
const mongoose = require("mongoose");

const GmailAccountSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },

    googleId: {
      type: String,
      required: true,
    },

    gmailEmail: {
      type: String,
      required: true,
    },

    accessToken: {
      type: String,
      required: true,
    },

    refreshToken: {
      type: String,
      select: false,
    },

    tokenExpiry: {
      type: Date,
      default: null,
    },

    scopes: {
      type: [String],
      default: [],
    },

    connected: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

GmailAccountSchema.index(
  { userId: 1, googleId: 1 },
  { unique: true }
);

module.exports = mongoose.model("GmailAccount", GmailAccountSchema);
