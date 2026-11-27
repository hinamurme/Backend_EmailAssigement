
const generateEmbedding = async (text) => {
  try {
    if (!text || !text.trim()) {
      throw new Error("Text is required for embedding");
    }

    const response = await fetch(
      "http://127.0.0.1:11434/api/embed",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "nomic-embed-text",
          input: text,
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Ollama API Error: ${response.status}`);
    }

    const data = await response.json();

    return data.embeddings[0];

  } catch (error) {
    console.error("Embedding Error:", error.message);
    throw error;
  }
};

module.exports = { generateEmbedding };
