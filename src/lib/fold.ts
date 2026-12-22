/** Minúsculas y sin tildes ni diéresis: «contrasena» encuentra «contraseña», y al revés */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Si el texto contiene la frase, con o sin tildes. La ñ vale por n («nino»
 * encuentra «niño») salvo que la frase la traiga: buscar «año» no es buscar
 * «ano», que está en «humano» y en «temprano».
 */
export function includesFolded(text: string, phrase: string): boolean {
  const keepEnye = /ñ/i.test(phrase.normalize("NFC"));
  const plain = (s: string) => fold(keepEnye ? s.normalize("NFC").replace(/ñ/gi, "\uE000") : s);
  return plain(text).includes(plain(phrase));
}
