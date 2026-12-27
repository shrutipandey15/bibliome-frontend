// The landing page's questions. LandingPage.jsx shows them and vite.config.js
// writes the same answers into the page as FAQPage data, so there is one copy.
// Dependency-free: Node imports it during the build.
import { ARCHETYPES } from "./archetypes.js";
import { EMO_COUNT } from "./pageHtml.js";

// = MIN_BOOKS (components/dna/constants.js); pinned in pageHtml.test.js.
export const FAQ_MIN_BOOKS = 5;

// The first six are shown; the rest wait behind "More questions".
export const FAQ = [
  { q: "Do I need an account?",
    d: "Not to look around. You can look up any book, read what it's about and how it opens, and log up to ten books you've read, kept in your browser. An account keeps them safe and starts your Reading DNA." },
  { q: "Is Bibliome free?",
    d: "Yes — free, with no ads, no third-party analytics or tracking scripts, and no data selling." },
  { q: "How many books before I get an archetype?",
    d: `${FAQ_MIN_BOOKS}. After ${FAQ_MIN_BOOKS} logged books the engine offers a first insight or two and usually an archetype — one of ${ARCHETYPES.length}, assigned from what you recorded, never a quiz and never something you pick. You can log the first few without an account. Deeper patterns wait on a bigger shelf.` },
  { q: "How is Bibliome different from Goodreads?",
    d: "No stars, no rankings, no page counts, no yearly goals, no streaks, no followers. Bibliome records how a book made you feel; Goodreads records that you read it." },
  { q: "Is my reading journal private?",
    d: "What you write in the private journal is end-to-end encrypted in your browser before it's sent. We can't read it — not from the database, not from a backup, not if compelled. The feelings you tag on a page aren't encrypted, because Reading DNA needs them. You can export or delete everything yourself." },
  { q: "Can I import my books from Goodreads or StoryGraph?",
    d: "Yes. Export your library as a CSV from Goodreads or The StoryGraph and upload it; Bibliome imports the titles and tells you honestly how many parsed, imported, and were skipped." },
  { q: "What is Bibliome?",
    d: `A private journal for readers. Instead of rating a book, you record what it did to you — which of ${EMO_COUNT} emotions it pulled, how hard, and how it left you. After ${FAQ_MIN_BOOKS} books it reads your patterns back as a reading archetype.` },
  { q: "Is Bibliome an emotion or mood book tracker?",
    d: `Yes — that's the whole idea. You log each book against ${EMO_COUNT} feelings grouped into six families, with a strength for each, instead of a star rating or a mood tag. Over time the emotions become a picture of you as a reader.` },
  { q: "How do I record how a book made me feel?",
    d: `You open one emotion family at a time, pick the feelings that fit from the ${EMO_COUNT}, and give each a strength. You can keep the line you couldn't forget, and when you finish a book you can trace its arc — how it began, how it felt in the thick of it, how it left you.` },
  { q: "What is Reading DNA and a reading archetype?",
    d: `Reading DNA is the profile Bibliome builds from your emotional patterns — the feelings you reach for, the ones you avoid, what shows up together. A reading archetype is the human-readable summary of that: one of ${ARCHETYPES.length}, such as the Grief Romantic or the Comfort Architect.` },
  { q: "What are the reading archetypes?",
    d: `Examples include the Grief Romantic, the Midnight Arsonist, and the Comfort Architect. There are ${ARCHETYPES.length} in total, each assigned from the emotional patterns in your own reading.` },
  { q: "Is there a Bibliome mobile app?",
    d: "Bibliome is a web app that installs to your home screen on phones and desktops, works offline for reading, and can send push notifications. There's no separate App Store or Play Store download." },
  { q: "Can I follow people or see follower counts?",
    d: "No. Nobody can follow you, and there are no counts on anything, anywhere — no followers, no likes tallied, no leaderboards. It's built so it can't become a social feed." },
  { q: "Does Bibliome track pages read, reading speed, or yearly goals?",
    d: "No. There are no page counts, no reading-speed stats, no yearly challenges, and no streaks. The only thing it measures is how books made you feel." },
  { q: "Can I share my Reading DNA?",
    d: "Yes. Each profile has a shareable card at its own link that anyone can open without an account. Nothing else on your profile is public." },
  { q: "How is Bibliome different from The StoryGraph?",
    d: "The StoryGraph analyses mood and pace to recommend your next read. Bibliome doesn't recommend books yet — it's a private emotional record of the books you've already read, and it turns that record into a reading personality rather than a to-read list." },
  { q: "Does Bibliome connect me with other readers?",
    d: "In one narrow way, called Resonance. When someone else has recorded the same book with almost the same feelings at almost the same strength, Bibliome offers you a single way to say so — you write a note first, they see the note and not you, and if they write back you both learn who the other is at the same moment." },
  { q: "How does Resonance match readers?",
    d: "Only on a shared book and the emotions you both recorded for it — never on how much you read, who you know, or anything social. You get at most three suggestions at a time, you can't search for people, and a decline is silent: the other reader is never told." },
  { q: "Can I read together with friends or share a reading list?",
    d: "Yes, through Collections. A collection is a curated set of books you can keep private or open to any signed-in reader, and you can invite specific people with a link. Each book in a shared collection has its own discussion page." },
  { q: "What are Echoes?",
    d: "Echoes are Bibliome's one small public room: short notes about what a book did to you. Whoever writes one decides whether anyone can read it, or only signed-in readers. They come in a chronological feed that ends with “you're caught up.” There's no path from an Echo to someone's profile or other posts, and you can block, mute, or report." },
];
