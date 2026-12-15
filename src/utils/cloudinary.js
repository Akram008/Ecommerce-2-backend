import { v2 as cloudinary } from "cloudinary";
import fs from 'fs/promises'

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

const uploadToCloudinary = async (filePath) => {
  try {
    const result = await cloudinary.uploader.upload(filePath);
    // Delete local file after successful upload
    await fs.unlink(filePath);
    
    return result;
  } catch (error) {
    // Try to delete local file even if Cloudinary upload fails
    // await fs.unlink(filePath)
    console.log("Cloudinary error:");
    console.log("name:", error.name);
    console.log("message:", error.message);
    console.log("http_code:", error.http_code);
    console.log("response:", error.response);
    console.log("raw:", error);

    throw error;
  }
};

export default uploadToCloudinary;