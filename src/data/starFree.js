// /book-tracker-without-star-ratings and /about. Same contract as comparisons.js:
// dependency-free (Node imports it in the build), and every claim about Bibliome
// has to be true of the shipped app.
//
// Claims about the other three apps were checked in December 2026 against their
// own sites and store listings (StoryGraph's optional ratings: Popular Science;
// Storyfeel's stars: seen in a signed-in account). Re-check them, and move
// UPDATED, whenever this page changes.
export const UPDATED = "2026-12-27";
export const UPDATED_TEXT = "27 December 2026";
export const STAR_FREE_PATH = "/book-tracker-without-star-ratings";

// Shruti's own words, from her Aftertaste reviews. `picks` is what she logged in
// Bibliome for that book, in the app's phrases; it shows once it is filled in.
// Leave it empty rather than guess: this section says "what they did to me".
export const MY_BOOKS = [
  { title: "The Fault in Our Stars", author: "John Green", picks: [],
    p: "I hate this book. I hate that it made me laugh so much. I read it in my first year of college, cried, finished it and cried more. I love this book. I really, really do." },
  { title: "Gone Girl", author: "Gillian Flynn", picks: [],
    p: "I hated these people. I was fascinated by these people. I wanted to throw the book across the room and immediately pick it back up. It also finally made me understand unreliable narrators." },
];

export const APPS = ["Bibliome", "StoryGraph", "Reading Journey", "Storyfeel"];
export const APP_TABLE = [
  ["What you log", "21 feelings, each with a strength", "Moods, pace, ratings, reviews", "Reading sessions, reactions, photos, notes", "Feelings, quotes, diary entries"],
  ["Star ratings", "None", "Optional", "Available", "Yes, including half stars"],
  ["Where it runs", "Web, installs to your home screen", "Web, iPhone, Android", "iPhone, iPad, Android, web", "Web, installs to your home screen"],
  ["Price", "Free", "Free; Plus is $4.99 a month", "Free; optional paid plan", "Free up to 20 books; then $4.99 a month"],
  ["Goodreads import", "Yes", "Yes", "Yes", "Yes"],
  ["Encryption", "Journal writing is end-to-end encrypted", "No end-to-end encryption stated", "No end-to-end encryption stated", "Diary is end-to-end encrypted"],
];

export const ELSEWHERE = [
  ["You want recommendations today:", "choose StoryGraph. Bibliome doesn’t recommend books yet. I’m building that now, based on feelings rather than stars."],
  ["You want reading stats and goals:", "choose StoryGraph. Bibliome doesn’t count pages or streaks."],
  ["You want to log every reading session:", "choose Reading Journey."],
  ["You want an app-store download:", "choose StoryGraph or Reading Journey. Bibliome has no app-store version."],
];

export const MOVING = [
  "Export your library as a CSV file from Goodreads or StoryGraph.",
  "Create a free Bibliome account and upload the file.",
  "Check the report, which shows how many books were imported and how many were skipped.",
  "Add feelings to the books you remember best.",
];

export const STAR_FREE_FAQ = [
  ["Is Bibliome free?", "Yes. There are no ads, and your data isn’t sold."],
  ["Do I need an account?", "Not to try it. You can log up to ten books in your browser. Clearing your browser data deletes them, so make an account if you want to keep them."],
  ["What happens after five books?", "With a free account, Bibliome compares your shelf with 12 reading archetypes, such as the Grief Romantic or the Comfort Architect. It names one if the pattern is clear, and tells you if it isn’t."],
  ["Is what I write private?", "What you write in the journal is end-to-end encrypted, so I can’t read it. The feelings you tag on a journal page aren’t, because Reading DNA needs them. Your shelf is separate: it’s private unless you share it, but the journal’s encryption doesn’t cover it."],
  ["Does Bibliome recommend books?", "Not yet. Recommendations are being built."],
  ["Is this the Bibliome app for Mac?", "No. That’s an unrelated PDF library app that shares the name."],
];
