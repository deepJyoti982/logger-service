// export function errorHandler(err, req, res, next) {
//   const status = err.statusCode || 500;
//   res.status(status).json({
//     message: err.message || 'Internal Server Error',
//     ...(err.details && { details: err.details })
//   });
// }

export function errorHandler(err, req, res, next) {
  if (res.headersSent){
    return next(err); // don't respond again
  }

  return res.status(500).json({
    message: err.message || 'Server error',
    success: false
  });
}
