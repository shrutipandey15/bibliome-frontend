/** Who will read a reply, said where it is written: whoever can read the echo. */
export default function ReplyNote({ signIn = false, open = false }) {
  return (
    <p className="eco-who">
      {signIn || open ? "Anyone on the internet can read replies here." : "Signed-in readers can read replies here."}
      {signIn && " Posting needs a free account. We’ll keep your words while you make one."}
      {!signIn && !open && " That stays true for yours if its author opens it to anyone later."}
    </p>
  );
}
