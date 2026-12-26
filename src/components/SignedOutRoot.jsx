import { Navigate, useLocation } from "react-router-dom";
import LandingPage from "../pages/LandingPage";
import { getCachedEntries } from "../services/offline";
import { stashReturn } from "../services/pendingInvite";

// Query params that mean "a visitor arrived from a campaign", not "a page in the
// app". Everything else on `/` (?view=, ?entry=, ?add=, ?letter=) is a deep link.
const MARKETING_PARAMS = /^(utm_|ref$|fbclid$|gclid$)/;

const isDeep = (pathname, search) =>
  pathname !== "/" || [...new URLSearchParams(search).keys()].some((k) => !MARKETING_PARAMS.test(k));

/** A first load of the landing page, a book's or Echoes, by someone with no shelf saved
 *  here: show it at once instead of a blank page while we ask whether they are
 *  signed in. For `/`, the boot script vite.config.js writes makes the same call. */
export const looksLikeVisitor = () => !getCachedEntries()
  && (/^\/(books|echoes)(\/|$)/.test(location.pathname) || !isDeep(location.pathname, location.search));

/**
 * Signed out, `/` is the landing page, and nothing else under it is: every other
 * path there is a page that needs an account. Park it and sign in, rather than
 * showing the landing page in its place and losing where they were going.
 * A bare `#section` on `/` is the landing page's own navigation, not a deep link.
 */
export default function SignedOutRoot({ onGetStarted }) {
  const { pathname, search, hash } = useLocation();
  if (isDeep(pathname, search)) {
    stashReturn(pathname + search + hash);
    return <Navigate to="/login" replace />;
  }
  return <LandingPage onGetStarted={onGetStarted} />;
}
