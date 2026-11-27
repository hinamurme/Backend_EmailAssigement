const { generateAIResponse } = require("../services/ollamaService");
const { searchEmails } = require("../services/vectorStoreService");

exports.chatWithAI = async (req, res) => {
  try {
    const { message } = req.body;

    // Validate user message
    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid message",
      });
    }

    // Send message to AI
    const aiResponse = await generateAIResponse(message.trim());

    return res.status(200).json({
      success: true,
      question: message,
      answer: aiResponse,
    });
  } catch (error) {
    console.error("AI Controller Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to generate AI response",
      error: error.message,
    });
  }
};

exports.generateEmailReply = async (req, res) => {
  try {
    const { emailSubject, emailBody } = req.body;

    if (!emailSubject?.trim() || !emailBody?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Email subject and body are required",
      });
    }

    const prompt = `
You are a professional email assistant.

Generate a polite, professional and natural email reply.

Email Subject:
${emailSubject}

Original Email:
${emailBody}

Instructions:
- Write in simple professional English.
- Keep the reply relevant to the original email.
- Do not invent dates, promises or personal information.
- Return only the email reply.
`;

    const aiResponse = await generateAIResponse(prompt);

    return res.status(200).json({
      success: true,
      reply: aiResponse,
    });
  } catch (error) {
    console.error("Email Reply Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to generate email reply",
    });
  }
};

// Search relevant emails from ChromaDB
exports.searchUserEmails = async (req, res) => {
  try {
    const { query } = req.body;

    if (!query || !query.trim()) {
      return res.status(400).json({
        success: false,
        message: "Search query is required",
      });
    }

    const userId = req.user.id;

    const results = await searchEmails(query, userId, 5);

    return res.status(200).json({
      success: true,
      count: results.length,
      results,
    });
  } catch (error) {
    console.error("Email Search Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to search emails",
    });
  }
};

// RAG: Ask AI questions using user's emails
exports.askEmails = async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid question",
      });
    }

    // 1. Get logged-in user ID
    const userId = req.user.id;

    // 2. Search relevant emails from ChromaDB
    const results = await searchEmails(message.trim(), userId, 5);
    console.log("TOP MATCHED EMAIL CONTENT:", results[0]?.document);
    let relevantResults = results;

    // Company-specific filtering
    if (/robomonk/i.test(message)) {
      relevantResults = results.filter((email) =>
        /robomonk/i.test(`${email.metadata.subject} ${email.document}`),
      );
    }

    if (!relevantResults.length) {
      return res.status(200).json({
        success: true,
        answer: "I couldn't find any relevant emails to answer your question.",
        sources: [],
      });
    }

    // 3. Prepare email context for AI
    const emailContext = relevantResults
      .map(
        (email, index) => `
Email ${index + 1}:
Subject: ${email.metadata.subject}
From: ${email.metadata.from}
Date: ${email.metadata.date}

Content:
${email.document}
`,
      )
      .join("\n\n");

    const prompt = `
You are an accurate AI email assistant.

IMPORTANT RULES:
1. Read all the relevant emails carefully.
2. Email 1, Email 2, etc. are separate email sources.
3. Never confuse information from one email with another.
4. Always identify which email contains the requested information.
5. If Email 1 contains the answer, use Email 1.
6. Never claim that information is missing if it is clearly present.
7. Do not invent facts or use outside knowledge.
8. If the answer is unavailable, say so clearly.

RELEVANT EMAILS:
${emailContext}

USER QUESTION:
${message}

Answer the question directly using the relevant email.
Mention the company name and job role correctly.
`;

    // 5. Generate answer using Ollama
    const aiResponse = await generateAIResponse(prompt);

    // 6. Return answer and source emails
    return res.status(200).json({
      success: true,
      question: message,
      answer: aiResponse,
      sources: relevantResults.map((email) => ({
        emailId: email.metadata.emailId,
        subject: email.metadata.subject,
        from: email.metadata.from,
        date: email.metadata.date,
      })),
    });
  } catch (error) {
    console.error("RAG Email Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Failed to answer using emails",
    });
  }
};
