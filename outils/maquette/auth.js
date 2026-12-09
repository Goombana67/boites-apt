export const getAuth = () => ({});
export class GoogleAuthProvider { setCustomParameters() {} }
export const signInWithPopup = async () => {}; export const signInWithRedirect = async () => {}; export const signOut = async () => {};
export const getRedirectResult = async () => null;
export function onAuthStateChanged(a, cb) { setTimeout(() => cb({ displayName: "Yoann LONG", email: "test@example.com", emailVerified: true }), 20); }
