export const generateUseerId = (mobile) => {
    // Take the last 10 digits of the mobile number
    const cleanedMobile = mobile.replace(/\D/g, '').slice(-10);
    return `USER-${cleanedMobile}`;
}

export const generateEmergencyId = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Math.random().toString(36).substr(2, 6).toUpperCase();
  return `EMG-${date}-${rand}`;
};