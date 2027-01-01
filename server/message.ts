import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { people } from "../lib/people.ts";
import { check, is } from "./check.ts";
import { today } from "./day.ts";
import { log } from "./log.ts";
import { limited } from "./login.ts";
import { sendMessage } from "./mail.ts";
import { sql } from "./sql.ts";

// The form on the start page, where anyone can write to one of us. It goes on as an email to INBOX_ and who it is for.
// Those are secrets, so that the addresses show neither on the page nor here. We save nothing but how many there have
// been today.
const message = new Hono();

const MOST = 20; // a day, from everyone

message.post(
  "/message",
  limited,
  check("json", { to: is.person, email: is.email, text: is.message, language: is.language }),
  async (c) => {
    const { to, ...written } = c.req.valid("json");
    const { meta } = await sql(
      c.env,
      `INSERT INTO messages (day, sent) VALUES (?1, 1)
       ON CONFLICT (day) DO UPDATE SET sent = sent + 1 WHERE sent < ?2`,
      today(),
      MOST,
    ).run();
    if (!meta.changes) {
      log.error("excess_rate_limit_exceeded", { at: "message" });
      throw new HTTPException(429, { message: "Too many messages today. Try again tomorrow." });
    }
    const { name } = people.find(({ id }) => id === to)!;
    const inbox = c.env[`INBOX_${to.toUpperCase()}` as const];
    if (!(await sendMessage(c.env, { ...written, name, inbox })))
      throw new HTTPException(502, { message: "Not sent", cause: "logged" });
    return c.body(null, 204);
  },
);

export default message;
