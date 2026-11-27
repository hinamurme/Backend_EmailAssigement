
let modelPromise;

const getModel = async () => {
    if (!modelPromise) {
        modelPromise = import("@langchain/ollama").then(({ ChatOllama }) => {
            return new ChatOllama({
                model: "llama3.2:3b",
                baseUrl: "http://localhost:11434",
                temperature: 0.3,
            });
        });
    }

    return modelPromise;
};

const generateAIResponse = async (message) => {
    try {
        const model = await getModel();

        const response = await model.invoke(message);

        return response.content;
    } catch (error) {
        console.error("Ollama AI Error:", error.message);
        throw error;
    }
};

module.exports = { generateAIResponse };
