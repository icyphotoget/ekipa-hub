// app/api/persona/route.ts
import { NextResponse } from "next/server";

const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
const HF_MODEL = "google/gemma-2-2b-it";

if (!HF_API_KEY) {
  console.warn("HUGGINGFACE_API_KEY is not set");
}

type Persona =
  | "normal"
  | "drunk"
  | "drama"
  | "clown"
  | "boomerCaps"
  | "toxicGamer"
  | "stoner"
  | "influencer"
  | "edgyTeen"
  | "sigmaGrinder";

export async function POST(req: Request) {
  if (!HF_API_KEY) {
    return NextResponse.json(
      { error: "Server nema podešen HUGGINGFACE_API_KEY." },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    const { text, persona } = body as { text: string; persona: Persona };

    if (!text || !persona) {
      return NextResponse.json(
        { error: "Nedostaje text ili persona." },
        { status: 400 }
      );
    }

    const personaInstruction = getPersonaInstruction(persona);

    const prompt = `
You are rewriting user messages into a specific persona in CROATIAN (if input is Croatian) or in the same language as input.

Persona description:
${personaInstruction}

Original message:
"${text}"

Rewrite this as if the persona wrote it. Keep it short, fun, and informal. Reply ONLY with the rewritten text, no explanations.
`.trim();

    const response = await fetch(
      "https://router.huggingface.co/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HF_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: HF_MODEL,
          messages: [
            {
              role: "user",
              content: prompt,
            },
          ],
          max_tokens: 160,
          temperature: 0.9,
          top_p: 0.9,
          stream: false,
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error("HF error:", errText);
      return NextResponse.json(
        { error: "Greška u AI servisu.", details: errText },
        { status: 500 }
      );
    }

    const data = (await response.json()) as any;
    const generated =
      data?.choices?.[0]?.message?.content?.trim?.() ?? "";

    if (!generated) {
      return NextResponse.json(
        { error: "AI nije vratio sadržaj.", raw: data },
        { status: 500 }
      );
    }

    return NextResponse.json({ text: generated });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Nešto je pošlo po zlu na serveru." },
      { status: 500 }
    );
  }
}

function getPersonaInstruction(persona: Persona): string {
  switch (persona) {
    case "drunk":
      return `
Lik je lagano pijan, piše opušteno, malo razbijena gramatika, puno "brt", "ajme", ponekad dupla slova i emoji tipa 🍺🤣.
Ne pretjeruj s psovkama, ali može biti blago vulgaran kao ekipa na izlasku.`;

    case "drama":
      return `
Drama queen, sve je preuveličano, puno emocija, caps lock ponekad, emoji 😭💅.
Kao da piše netko tko od svake sitnice radi drama story.`;

    case "clown":
      return `
Šaljivi idiot, stalno ubacuje fore, glupe doskočice, mem vibe, emoji 🤡😂.
Tekst zvuči kao da ekipa u grupi zna da je to sprdnja.`;

    case "boomerCaps":
      return `
Balkanski tata / boomer, piše često CAPS LOCK, puno uskličnika, malo oldschool stil.
Komentira kako je sve danas glupost, ali simpatično.`;

    case "toxicGamer":
      return `
Lik zvuči kao toxic gamer. Kratke rečenice, caps lock, fraze tipa "GIT GUD", "skill issue", pasivno agresivan ton, povremeni meme izraz. Dodaj 🎮☠️.`;

    case "stoner":
      return `
Lik je chill stoner. Spor, razvučene riječi, puno "brt", "aajoooj", "haha čovječe". Vrlo opušten ton, emoji 🌿😶‍🌫️.`;

    case "influencer":
      return `
Lik je balkanska influencerica. Jako pozitivan ton, puno emoji 💋✨, izrazi tipa "OMG babe", "slayy", "doslovno obsessed", "ovo je life hack".`;

    case "edgyTeen":
      return `
Lik je edgy tinejdžer. Kratke, dramatične rečenice, malo dark humor, nihilističke opaske, emoji 😈🖤. Izbjegavaj bilo kakav stvarno štetan ili ekstreman sadržaj.`;

    case "sigmaGrinder":
      return `
Lik je sigma grindset alpha lik. Motivacijski ton, priča o fokusu, disciplini, radu dok drugi spavaju, "brutal truth". Povremeno koristi riječi kao "alpha", "grind", emoji 🧠💼😤.`;

    case "normal":
    default:
      return `
Piši samo malo zabavnije, opušten, razgovorni stil, ali bez velikih promjena.
`;
  }
}
