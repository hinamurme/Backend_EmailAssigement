const { ChromaClient } = require("chromadb");
const { generateEmbedding } = require("./embeddingService");

const client = new ChromaClient({
  host: "127.0.0.1",
  port: 8001,
  ssl: false,
});

const COLLECTION_NAME = "emails_vectors";

let collectionPromise;

const getCollection = async () => {
  if (!collectionPromise) {
    collectionPromise = client
      .getOrCreateCollection({
        name: COLLECTION_NAME,
        embeddingFunction: null,
      })
      .catch((error) => {
        collectionPromise = null;
        throw error;
      });
  }

  return collectionPromise;
};

// Save email in ChromaDB
const storeEmail = async (email, userId) => {
  try {
    if (!email.id) {
      throw new Error("Email ID is required");
    }
    if (!userId) {
      throw new Error("User ID is required");
    }

    const emailText = `
      Subject: ${email.subject || ""}
      From: ${email.from || ""}
      Date: ${email.date || ""}
      Snippet: ${email.snippet || ""}
      Body: ${email.body || ""}
    `;

    const embedding = await generateEmbedding(emailText);

    const collection = await getCollection();

    const metadata = {
      userId: String(userId),
      emailId: String(email.id),
      subject: String(email.subject || ""),
      from: String(email.from || ""),
      date: String(email.date || ""),
      threadId: String(email.threadId || ""),
    };

    await collection.upsert({
      ids: [`${userId}_${email.id}`],
      embeddings: [embedding],
      documents: [emailText],
      metadatas: [metadata],
    });

    return {
      success: true,
      emailId: email.id,
      message: "Email stored successfully",
    };
  } catch (error) {
    console.error("Store Email Error:", error.message);
    throw error;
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



module.exports = {
  storeEmail,
  searchEmails,
  getCollection,
};
