import { connectDB } from '../config/db.js';

export async function getAllBranches(req, res) {
  try {
    const db = await connectDB();
    const branches = await db.collection('availableAreas')
      .find({ isActive: true }) 
      .project({
        _id: 0,
        id: 1,
        photo: 1,
        title: 1,
        subtitle: 1,
        location: 1
      })
      .sort({ createdAt: -1 })
      .toArray();

    if (!branches.length) {
      return res.status(404).json({
        statusCode: 404,
        success: false,
        message: "No branches found"
      });
    }

    res.status(200).json({
      statusCode: 200,
      success: true,
      data: branches
    });
  } catch (error) {
    console.error("getAllBranches error:", error);
    res.status(500).json({
      statusCode: 500,
      success: false,
      message: "Internal Server Error"
    });
  }
}