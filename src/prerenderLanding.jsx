import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { ThemeProvider } from "./contexts/ThemeContext";
import LandingPage from "./pages/LandingPage";

/** The landing page as HTML, for the build (vite.config.js). Never in the bundle. */
export const render = () => renderToStaticMarkup(
  <StaticRouter location="/"><ThemeProvider><LandingPage onGetStarted={() => {}} /></ThemeProvider></StaticRouter>,
);
