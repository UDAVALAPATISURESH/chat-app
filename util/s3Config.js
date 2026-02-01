const { S3Client } = require("@aws-sdk/client-s3");

// Check if S3 is configured
const isS3Configured = process.env.AWS_ACCESS_KEY_ID && 
                        process.env.AWS_SECRET_ACCESS_KEY && 
                        process.env.AWS_S3_BUCKET_NAME;

// Initialize S3 client (only if configured)
let s3Client = null;
if (isS3Configured) {
  try {
    s3Client = new S3Client({
      region: process.env.AWS_REGION || "us-east-1",
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    });
  } catch (error) {
    console.error("Error initializing S3 client:", error);
    s3Client = null;
  }
}

// S3 bucket configuration
const S3_BUCKET_NAME = process.env.AWS_S3_BUCKET_NAME;
const S3_BUCKET_REGION = process.env.AWS_REGION || "us-east-1";

// Generate S3 URL for a file
function getS3FileUrl(key) {
  if (!key) return null;
  
  // If it's already a full URL, return it
  if (key.startsWith("http://") || key.startsWith("https://")) {
    return key;
  }
  
  // Generate S3 URL
  // Option 1: Public bucket URL
  if (process.env.AWS_S3_PUBLIC_URL) {
    return `${process.env.AWS_S3_PUBLIC_URL}/${key}`;
  }
  
  // Option 2: Standard S3 URL
  return `https://${S3_BUCKET_NAME}.s3.${S3_BUCKET_REGION}.amazonaws.com/${key}`;
}

module.exports = {
  s3Client,
  S3_BUCKET_NAME,
  S3_BUCKET_REGION,
  getS3FileUrl,
};
