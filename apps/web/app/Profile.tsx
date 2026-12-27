"use client";
import { useState } from "react";
import PastOrders from "./PastOrders";
import { api } from "./api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];

/** Sign up, log in, or (with a user) edit the profile. */
export default function Profile({ user, onDone, onBack }: { user?: any; onDone: (u: any) => void; onBack?: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("signup");
  const [error, setError] = useState("");
  const full = !!user || mode === "signup";

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "");
    const profile = full && {
      city: text("city"), diet: text("diet"), allergens: f.getAll("allergens"),
      address: text("address"), ...(text("budget") && { budget: Number(text("budget")) }),
    };
    const creds = !user && { email: text("email"), password: text("password") };
    try {
      setError("");
      onDone(user
        ? await api("/me", "PUT", profile)
        : await api(`/auth/${mode}`, "POST", { ...creds, ...profile }));
    } catch (err: any) {
      setError(err.message);
    }
  }

  const form = (
    <form className="profile" onSubmit={submit}>
      <h1>{user ? "Your profile" : mode === "signup" ? "Create your account" : "Log in"}</h1>
      {!user && (
        <>
          <label>Email<input name="email" type="email" required autoComplete="email" /></label>
          <label>Password<input name="password" type="password" minLength={8} required autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
        </>
      )}
      {full && (
        <>
          <label>City<select name="city" defaultValue={user?.city}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Delivery address<input name="address" defaultValue={user?.address} /></label>
          <label>Diet
            {/* A saved diet that isn't listed must be re-chosen, never silently changed. */}
            <select name="diet" required defaultValue={!user ? "veg" : ["veg", "nonveg"].includes(user.diet) ? user.diet : ""}>
              <option value="" disabled>Choose your diet</option>
              <option value="veg">Vegetarian</option><option value="nonveg">Non-vegetarian</option>
            </select>
          </label>
          <fieldset>
            <legend>Allergies</legend>
            {ALLERGENS.map((a) => (
              <label key={a} className="check">
                <input type="checkbox" name="allergens" value={a} defaultChecked={user?.allergens.includes(a)} />{a.replace("_", " ")}
              </label>
            ))}
            <p className="safety">Genie blocks dishes that list these allergens. It can’t check for cross-contamination, so contact the restaurant if your allergy is severe.</p>
          </fieldset>
          <label>Usual budget (₹)<input name="budget" type="number" min={1} defaultValue={user?.budget} /></label>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary">{user ? "Save profile" : mode === "signup" ? "Create account" : "Log in"}</button>
      {!user && (
        <button type="button" className="link" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "New here? Create an account" : "Have an account? Log in"}
        </button>
      )}
    </form>
  );

  if (user)
    return (
      <div className="account">
        <button type="button" className="back" onClick={onBack}>← Back to chat</button>
        {form}
        <PastOrders />
      </div>
    );
  return (
    <div className="auth">
      <section className="intro">
        <strong>Genie by Twiggy</strong>
        <h2>Say what you’re craving.</h2>
        <p>Genie finds it, checks it against your diet and allergies, and waits for your go-ahead before ordering.</p>
        <ul>
          <li>Veg or non-veg</li>
          <li>Your allergens are checked on every order</li>
          <li>Live order tracking in the chat</li>
        </ul>
      </section>
      <div>{form}</div>
    </div>
  );
}
