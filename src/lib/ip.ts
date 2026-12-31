/**
 * La parte de una IP que identifica a una conexión. Una IPv4 cuenta entera; una
 * IPv6, por su /64: es lo que recibe cada conexión, y dentro de él el
 * dispositivo cambia de dirección cuando quiere.
 *
 * Pura: la usa el hash de IP (utils.ts) y se prueba sola.
 */
import { isIPv6 } from "node:net";

export function connectionIp(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  // `::` son los grupos en cero que faltan para llegar a ocho
  const groups = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}
