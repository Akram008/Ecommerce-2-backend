import dotenv from "dotenv";
dotenv.config();

import fs from "fs";
import path from "path";

const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;

const filePath = "./public/uploads/1794205302629-290509787.jpg";

const form = new FormData();

const fileBuffer = fs.readFileSync(filePath);

const file = new Blob([fileBuffer], {
    type: "image/jpeg"
});

form.append("file", file, path.basename(filePath));
form.append("folder", "Ecommerce2");

const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");

try {
    const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
            method: "POST",
            headers: {
                Authorization: `Basic ${auth}`
            },
            body: form
        }
    );

    console.log("STATUS:", response.status);

    console.log(
        "X-CLD-ERROR:",
        response.headers.get("x-cld-error")
    );

    console.log("RESPONSE BODY:", await response.text());

} catch (error) {
    console.error("NETWORK ERROR:", error);
}