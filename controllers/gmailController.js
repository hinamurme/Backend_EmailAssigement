const crypto = require("crypto");
const { google } = require("googleapis");
const oauth2Client = require("../config/googleAuth");
const GmailAccount = require("../models/GmailAccount.js");
const OAuthState = require("../models/OAuthState.js");
const { storeEmail } = require("../services/vectorStoreService");

const { encryptToken, decryptToken } = require("../utils/tokenEncryption");

exports.connectGmail = async (req, res) => {
  try {
    const userId = req.user.id;
    const state = crypto.randomBytes(32).toString("hex");
    const stateHash = crypto.createHash("sha256").update(state).digest("hex");
    const savedState = await OAuthState.create({
      stateHash,
      userId,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    console.log("STATE SAVED:", savedState.stateHash);
    console.log("STATE EXPIRY:", savedState.expiresAt);
    // Google OAuth URL
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: [
        "openid",
        "email",
        "profile",
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.send",
      ],
      state,
    });

    res.status(200).json({
      success: true,
      authUrl,
    });
  } catch (error) {
    console.error("Gmail Connect Error:", error.message);
    console.error("Connect Gmail Error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to connect Gmail",
    });
  }
};

exports.gmailCallback = async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (!state || typeof state !== "string") {
      return res.status(400).send("Invalid OAuth state");
    }
    const stateHash = crypto.createHash("sha256").update(state).digest("hex");
    console.log("CALLBACK STATE HASH:", stateHash);

    const checkState = await OAuthState.findOne({ stateHash });

    console.log("STATE FOUND:", !!checkState);
    console.log("STATE EXPIRY:", checkState?.expiresAt);
    console.log("CURRENT TIME:", new Date());
    const savedState = await OAuthState.findOneAndDelete({
      stateHash,
      expiresAt: { $gt: new Date() },
    });

    if (!savedState) {
      return res.status(400).send("Invalid or expired OAuth state");
    }

    if (error) {
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?gmail=denied`);
    }
    if (!code || typeof code !== "string") {
      return res.status(400).send("Authorization code missing");
    }

    // Exchange authorization code for tokens
    const { tokens } = await oauth2Client.getToken(code);
    // 👇 YAHAN ADD KARO
    console.log("Google OAuth tokens:", {
      accessToken: !!tokens.access_token,
      refreshToken: !!tokens.refresh_token,
      expiryDate: tokens.expiry_date,
    });
    if (!tokens.access_token) {
      throw new Error("Google access token missing");
    }
    oauth2Client.setCredentials(tokens);

    // Get Google account information
    const oauth2 = google.oauth2({
      version: "v2",
      auth: oauth2Client,
    });

    const { data: profile } = await oauth2.userinfo.get();

    if (!profile.id || !profile.email || !profile.verified_email) {
      throw new Error("Google account verification failed");
    }

    // Find existing Gmail connection
    const existingAccount = await GmailAccount.findOne({
      userId: savedState.userId,
      googleId: profile.id,
    }).select("+refreshToken");

    // Preserve old refresh token if Google does not return a new one
    const refreshToken = tokens.refresh_token
      ? encryptToken(tokens.refresh_token)
      : existingAccount?.refreshToken;

    if (!refreshToken) {
      throw new Error(
        "Refresh token missing. Revoke app access and reconnect Gmail.",
      );
    }

    // Save encrypted tokens
    await GmailAccount.findOneAndUpdate(
      {
        userId: savedState.userId,
        googleId: profile.id,
      },
      {
        $set: {
          gmailEmail: profile.email,
          accessToken: encryptToken(tokens.access_token),
          refreshToken,
          tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
          scopes: tokens.scope ? tokens.scope.split(" ") : [],
          connected: true,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      },
    );

    // Return user to frontend
    return res.redirect(
      `${process.env.FRONTEND_URL}/dashboard?gmail=connected`,
    );
  } catch (error) {
    console.error("Gmail Callback Error:", error.message);

    return res.redirect(`${process.env.FRONTEND_URL}/dashboard?gmail=error`);
  }
};

const getEmailBody = (payload) => {
  if (!payload) return "";

  // HTML tags ko readable text mein convert karna
  const htmlToText = (html) => {
    return html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  };

  let plainText = "";
  let htmlText = "";

  const extractBody = (part) => {
    if (!part) return;

    if (part.mimeType === "text/plain" && part.body?.data) {
      plainText += Buffer.from(part.body.data, "base64url").toString("utf8");
    }

    if (part.mimeType === "text/html" && part.body?.data) {
      htmlText += Buffer.from(part.body.data, "base64url").toString("utf8");
    }

    if (part.parts) {
      part.parts.forEach(extractBody);
    }
  };

  extractBody(payload);

  // Plain text available hai toh pehle wahi return karo
  if (plainText.trim()) {
    return plainText.trim();
  }

  // Otherwise HTML ko readable text mein convert karo
  if (htmlText.trim()) {
    return htmlToText(htmlText);
  }

  return "";
};

exports.getGmailEmails = async (req, res) => {
  try {
    // 1. Find logged-in user's Gmail account
    const account = await GmailAccount.findOne({
      userId: req.user.id,
      connected: true,
    }).select("+refreshToken");

    if (!account || !account.refreshToken) {
      return res.status(404).json({
        success: false,
        message: "Gmail account not connected",
      });
    }

    // 2. Create a separate OAuth client for this user
    const userOAuthClient = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI,
    );

    userOAuthClient.setCredentials({
      refresh_token: decryptToken(account.refreshToken),
    });

    // 3. Connect to Gmail API
    const gmail = google.gmail({
      version: "v1",
      auth: userOAuthClient,
    });

    // 4. Fetch latest 10 emails
    const listResponse = await gmail.users.messages.list({
      userId: "me",
      q: "RoboMonk",
      maxResults: 10,
    });

    const messages = listResponse.data.messages || [];

    // 5. Fetch complete details of each email
    const emails = await Promise.all(
      messages.map(async (message) => {
        const response = await gmail.users.messages.get({
          userId: "me",
          id: message.id,
          format: "full",
        });

        const email = response.data;
        const headers = email.payload?.headers || [];

        const getHeader = (name) =>
          headers.find(
            (header) => header.name.toLowerCase() === name.toLowerCase(),
          )?.value || "";

        return {
          id: email.id,
          threadId: email.threadId,
          from: getHeader("From"),
          subject: getHeader("Subject"),
          date: getHeader("Date"),
          snippet: email.snippet || "",
          body: getEmailBody(email.payload),
        };
      }),
    );
    console.log(
      "ROBO MONK EMAIL:",
      emails.filter((email) =>
        email.subject?.toLowerCase().includes("robomonk"),
      ),
    );
    // 6. Store fetched emails in ChromaDB
    const vectorResults = await Promise.allSettled(
      emails.map((email) => storeEmail(email, req.user.id)),
    );

    const storedCount = vectorResults.filter(
      (result) => result.status === "fulfilled",
    ).length;

    const failedCount = vectorResults.length - storedCount;

    console.log("Emails fetched:", emails.length);
    console.log("Emails stored in ChromaDB:", storedCount);
    console.log("Embedding failures:", failedCount);

    return res.status(200).json({
      success: true,
      count: emails.length,
      storedInChromaDB: storedCount,
      embeddingFailures: failedCount,
      emails,
    });
  } catch (error) {
    console.error("Fetch Gmail Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch Gmail emails",
    });
  }
};

exports.replyToEmail = async (req, res) => {
  try {
    const { emailId, body } = req.body;

    // 1. Validate request
    if (!emailId || typeof emailId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email ID is required",
      });
    }

    if (!body || typeof body !== "string" || !body.trim()) {
      return res.status(400).json({
        success: false,
        message: "Reply message cannot be empty",
      });
    }

    // 2. Find connected Gmail account
    const account = await GmailAccount.findOne({
      userId: req.user.id,
      connected: true,
    }).select("+refreshToken");

    if (!account || !account.refreshToken) {
      return res.status(404).json({
        success: false,
        message: "Gmail account not connected",
      });
    }

    // 3. Create Gmail OAuth client
    const userOAuthClient = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI,
    );

    userOAuthClient.setCredentials({
      refresh_token: decryptToken(account.refreshToken),
    });

    const gmail = google.gmail({
      version: "v1",
      auth: userOAuthClient,
    });

    // 4. Get original email details
    const originalResponse = await gmail.users.messages.get({
      userId: "me",
      id: emailId,
      format: "full",
    });

    const originalEmail = originalResponse.data;
    const headers = originalEmail.payload?.headers || [];

    const getHeader = (name) =>
      headers.find((header) => header.name.toLowerCase() === name.toLowerCase())
        ?.value || "";

    const fromHeader = getHeader("From");
    const originalSubject = getHeader("Subject") || "(No subject)";
    const messageId = getHeader("Message-ID");
    const previousReferences = getHeader("References");

    // 5. Extract sender email address
    const emailMatch = fromHeader.match(
      /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
    );

    if (!emailMatch) {
      return res.status(400).json({
        success: false,
        message: "Unable to identify original sender email",
      });
    }

    const to = emailMatch[0];

    if (!messageId) {
      return res.status(400).json({
        success: false,
        message: "Original email Message-ID is missing",
      });
    }

    // 6. Prepare reply subject and MIME message
    const cleanSubject = originalSubject
      .replace(/[\r\n]/g, " ")
      .replace(/^(\s*re:\s*)+/i, "")
      .trim();

    const replySubject = `Re: ${cleanSubject}`;

    const encodedSubject = `=?UTF-8?B?${Buffer.from(replySubject, "utf8").toString("base64")}?=`;

    const references = [previousReferences, messageId]
      .filter(Boolean)
      .join(" ");

    const encodedBody = Buffer.from(body.trim(), "utf8").toString("base64");

    const mimeMessage = [
      `To: ${to}`,
      `Subject: ${encodedSubject}`,
      `In-Reply-To: ${messageId}`,
      `References: ${references}`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      encodedBody,
    ].join("\r\n");

    const raw = Buffer.from(mimeMessage)
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

    // 7. Send reply in the same Gmail thread
    const sentResponse = await gmail.users.messages.send({
      userId: "me",
      requestBody: {
        raw,
        threadId: originalEmail.threadId,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Reply sent successfully",
      sentEmailId: sentResponse.data.id,
      threadId: sentResponse.data.threadId,
      to,
    });
  } catch (error) {
    console.error("Gmail Reply Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to send reply",
      error: error.message,
    });
  }
};

const searchEmails = async (query, userId, limit = 5) => {
  try {
    if (!query || !query.trim()) {
      throw new Error("Search query is required");
    }

    if (!userId) {
      throw new Error("User ID is required");
    }

    const queryEmbedding = await generateEmbedding(query);

    const collection = await getCollection();

    const results = await collection.query({
      queryEmbeddings: [queryEmbedding],
      nResults: limit,
      where: {
        userId: String(userId),
      },
    });

    return results.ids[0].map((id, index) => ({
      id,
      document: results.documents[0][index],
      metadata: results.metadatas[0][index],
      distance: results.distances?.[0]?.[index],
    }));
  } catch (error) {
    console.error("Search Emails Error:", error.message);
    throw error;
  }
};
