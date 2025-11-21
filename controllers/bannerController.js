import { connectDB } from '../config/db.js';
export async function getAllBanners(req, res) {
  try {
    const db = await connectDB();
    const banners = await db.collection('banners').find().toArray();

    if (!banners || banners.length === 0) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        message: "No banners found"
      })
    }
    res.status(200).json({
      statusCode: 200,
      success: true,
      data: banners
    });
  } catch (error) {
    console.error("getAllBanners error:", error);
    res.status(500).json({
      statusCode: 500,
      success: false,
      message: "Internal Server Error"
    });
  }
}


export async function getBannerDetails(req, res) {
  try {
    const { bannerId } = req.params;
    const db = await connectDB();
    const banner = await db.collection('banners').findOne({ bannerId });

    if (!banner) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        message: "Banner not found"
      });
    }

    res.status(200).json({
      statusCode: 200,
      success: true,
      data: banner
    });
  } catch (error) {
    console.error("getBannerDetails error:", error);
    res.status(500).json({
      statusCode: 500,
      success: false,
      message: "Internal Server Error"
    });
  }
}
