export async function createUserIndexes(db) {
  const userCol = db.collection('users');
  // await userCol.createIndex({ mobile: 1 }, { unique: true });
  await userCol.createIndex({ email: 1 }, { unique: false });
}