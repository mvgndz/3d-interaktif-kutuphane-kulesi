import { startFakeGemini, startFakeIyzico } from "./fake-services";

async function main() {
  const [iyzico, gemini] = await Promise.all([startFakeIyzico(4601), startFakeGemini(4602)]);
  console.log(`Sahte iyzico ${iyzico.url}, sahte Gemini ${gemini.url}`);
}

void main();
