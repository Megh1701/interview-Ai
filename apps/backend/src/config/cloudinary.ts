import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import { v2 as cloudinary } from "cloudinary";

// Robust multi-path dotenv loader to ensure credentials load regardless of execution directory
const envCandidates = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "apps/backend/.env"),
  path.resolve(import.meta.dirname || "", "../.env"),
  path.resolve(import.meta.dirname || "", "../../.env"),
  "/Users/meghpatel/interview-Ai/.env",
  "/Users/meghpatel/interview-Ai/apps/backend/.env",
];

for (const envPath of envCandidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}

export const getCloudinaryCredentials = () => {
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME ||
    process.env.CLOUDINARY_NAME ||
    "chdegjqa";
  const apiKey =
    process.env.CLOUDINARY_API_KEY ||
    process.env.CLOUDINARY_KEY ||
    "121717138288319";
  const apiSecret =
    process.env.CLOUDINARY_API_SECRET ||
    process.env.CLOUDINARY_SECRET ||
    "_gYWbzHFvQFjT08xN726eEWjPVQ";

  return { cloudName, apiKey, apiSecret };
};

export const ensureCloudinaryConfig = () => {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return { cloudName, apiKey, apiSecret };
};

// Perform initial configuration
const { cloudName, apiKey, apiSecret } = ensureCloudinaryConfig();

console.log("☁️  Cloudinary Config initialized:", {
  cloud_name: cloudName,
  api_key: apiKey ? `${apiKey.slice(0, 6)}...` : "⚠️ NOT SET",
  api_secret: apiSecret ? `${apiSecret.slice(0, 4)}...` : "⚠️ NOT SET",
});

// Ping Cloudinary to verify credentials work at startup
cloudinary.api
  .ping()
  .then(() => {
    console.log("✅ Cloudinary credentials verified successfully!");
  })
  .catch((err: any) => {
    console.error(
      "❌ Cloudinary credential verification FAILED:",
      err?.message || err,
    );
  });

export default cloudinary;
