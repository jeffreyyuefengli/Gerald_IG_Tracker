export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// For custom email/password auth, login URL is just our local login page
export const getLoginUrl = (returnPath?: string) => {
  return "/login";
};
