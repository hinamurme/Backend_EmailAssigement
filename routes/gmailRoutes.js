const express= require("express")
const router = express.Router()

const {
    connectGmail,
    gmailCallback,
     getGmailEmails,
     replyToEmail
} = require("../controllers/gmailController.js");
const authMiddleware = require("../middleware/middleware");

// JWT required for connecting Gmail
router.get("/connect", authMiddleware, connectGmail);

// Google callback is public.
// OAuth state validates the initiating user.
router.get("/callback", gmailCallback);
router.get("/emails", authMiddleware, getGmailEmails);
router.post("/reply", authMiddleware, replyToEmail);

module.exports = router;