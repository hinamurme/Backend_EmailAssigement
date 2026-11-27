const mongoose = require("mongoose");
const conectDB = async () => {
  try {
    const mongoUri = process.env.MONGO_URI;
    if (!mongoUri) {
      throw new Error("MONGO_URI is not set. Check config/.env.");
    }
    await mongoose.connect(mongoUri);
    console.log("MongoDB COnnect Successfully");
  } catch (error) {
    console.log("MongoDB Connection Error:", error.message);
    process.exit(1);
  }
};
module.exports = conectDB;
