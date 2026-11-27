const crypto = require("crypto");
const ALGORITHM = "aes-256-gcm";

const getEncryptionKey = () => {
  const key = process.env.TOKEN_ENCRYPTION_KEY;
  if (!key || !/^[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be a 64-character hex string");
  }
   return Buffer.from(key, "hex");
}
  const encryptToken = (token) => {
    if (!token) return null;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
    let encrypted = cipher.update(token, "utf8", "hex");
    encrypted += cipher.final("hex");
    const authTag = cipher.getAuthTag().toString("hex");
    return [iv.toString("hex"), authTag, encrypted].join(":");
  };
  // Decrypt token
  const decryptToken = (encryptedToken) => {
    if (!encryptedToken) return null;
    const [ivHex, authTagHex, encrypted] = encryptedToken.split(":");
    if (!ivHex || !authTagHex || !encrypted) {
      throw new Error("Invalid encrypted token format");
    }
    const decipher = crypto.createDecipheriv(
      ALGORITHM,
      getEncryptionKey(),
      Buffer.from(ivHex, "hex"),
    );
    decipher.setAuthTag(Buffer.from(authTagHex, "hex"));

    let decrypted = decipher.update(encrypted, "hex", "utf8");
    decrypted += decipher.final("utf8");

    return decrypted;
  };

module.exports = {
  encryptToken,
  decryptToken,
};
