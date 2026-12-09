
import cloudinary from "../config/cloudinary.js";

const uploadOnCloudinary = (fileBuffer, folder = "codexlove/avatars") => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        resolve(result);
      }
    );

    uploadStream.end(fileBuffer);
  });
};

const deleteFromCloudinary = async (publicId) => {
  if (!publicId) return null;

  return await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
  });
};

export { uploadOnCloudinary , deleteFromCloudinary};
