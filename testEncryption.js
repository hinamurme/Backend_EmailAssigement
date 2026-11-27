require("dotenv").config({
    path: "./config/.env"
});

const {
    encryptToken,
    decryptToken
} = require("./utils/tokenEncryption.js");

const originalToken = "my-secret-google-token";

const encrypted = encryptToken(originalToken);
const decrypted = decryptToken(encrypted);

console.log("Original:", originalToken);
console.log("Encrypted:", encrypted);
console.log("Decrypted:", decrypted);

console.log(
    "Test:",
    originalToken === decrypted ? "SUCCESS" : "FAILED"
);