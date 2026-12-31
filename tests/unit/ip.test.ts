import { expect, it } from "vitest";
import { connectionIp } from "@/lib/ip";

it("una IPv4 queda como está", () => {
  expect(connectionIp("203.0.113.7")).toBe("203.0.113.7");
  expect(connectionIp("::ffff:203.0.113.7")).toBe("203.0.113.7");
  expect(connectionIp("0.0.0.0")).toBe("0.0.0.0");
});

it("las IPv6 de una misma conexión cuentan como una", () => {
  const same = ["2001:db8:1:2::1", "2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:0DB8:0001:0002:0:0:0:9", "2001:db8:1:2::"];
  expect(new Set(same.map(connectionIp))).toEqual(new Set(["2001:db8:1:2::/64"]));
  expect(connectionIp("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
  expect(connectionIp("2001:db8::1")).toBe("2001:db8:0:0::/64");
  expect(connectionIp("::1")).toBe("0:0:0:0::/64");
});

it("lo que no es una IP no rompe", () => {
  for (const raw of ["", "no-es-una-ip", "2001:db8:::1"]) expect(connectionIp(raw)).toBe(raw);
});
