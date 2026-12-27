"use client";
import { useState } from "react";
import { api } from "./api";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const ALLERGENS = ["dairy", "gluten", "soy", "peanut", "tree_nut", "egg", "shellfish"];

/** Sign up, log in, or (with a user) edit the profile. */
export default function Profile({ user, onDone }: { user?: any; onDone: (u: any) => void }) {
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

  return (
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
            <select name="diet" defaultValue={user?.diet ?? "veg"}>
              <option value="veg">Vegetarian</option><option value="jain">Jain</option>
              <option value="eggetarian">Eggetarian</option><option value="nonveg">Non-vegetarian</option>
            </select>
          </label>
          <fieldset>
            <legend>Allergies</legend>
            {ALLERGENS.map((a) => (
              <label key={a} className="check">
                <input type="checkbox" name="allergens" value={a} defaultChecked={user?.allergens.includes(a)} />{a.replace("_", " ")}
              </label>
            ))}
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
}
