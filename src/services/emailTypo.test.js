import { expect, it } from "vitest";
import { emailTypo } from "./emailTypo";

it.each([["a@gmial.com", "a@gmail.com"], ["a@gmail.co", "a@gmail.com"], ["A@Hotnail.com", "a@hotmail.com"]])("%s → %s",
  (typed, meant) => expect(emailTypo(typed)).toBe(meant));

it.each(["a@gmail.com", "a@ymail.com", "a@mail.com", "a@yahoo.co.in", "a@yahoo.co.uk", "a@outlook.in", "a@iitb.ac.in", "a@", "", "a@b@gmial.com"])(
  "leaves %s alone", (typed) => expect(emailTypo(typed)).toBeNull());
