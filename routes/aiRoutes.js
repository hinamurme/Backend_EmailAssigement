
const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/middleware");
const { chatWithAI,generateEmailReply ,searchUserEmails,askEmails} = require("../controllers/aiController.js");

// AI Chat API
router.post("/chat", chatWithAI);
router.post("/email-reply", generateEmailReply);
router.post("/search-emails", authMiddleware, searchUserEmails);
// RAG: Ask questions using stored emails
router.post("/ask-emails", authMiddleware, askEmails);
module.exports = router;
