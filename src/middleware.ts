import { NextResponse, type NextRequest } from "next/server";
import { BOTFORGE_WEB_CLIENT_MARKER } from "@/lib/security/botforge-client-marker";
import {
  buildAllowedOriginsFromProcessEnv,
  isApiMutationMethod,
  isOriginAllowedForMutation,
  shouldCheckOriginForApiPath,
} from "@/lib/security/api-mutation-origin";

const PROTECTED_PREFIXES = ["/dashboard", "/bots", "/templates", "/settings"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/") && isApiMutationMethod(req.method) && shouldCheckOriginForApiPath(pathname)) {
    const origin = req.headers.get("origin");
    if (origin) {
      const allowed = buildAllowedOriginsFromProcessEnv();
      if (!isOriginAllowedForMutation(origin, allowed)) {
        return NextResponse.json(
          { error: "Отклонено: недопустимый Origin для этого запроса." },
          { status: 403 }
        );
      }
    }
  }

  if (
    (pathname === "/api/bots" || pathname === "/api/bots/mutation-token") &&
    req.method === "POST"
  ) {
    const probe = req.headers.get("x-botforge-client")?.trim();
    if (probe !== BOTFORGE_WEB_CLIENT_MARKER) {
      return NextResponse.json(
        {
          error: "Отклонено: недопустимый клиент мутации (отсутствует или неверный X-BotForge-Client).",
        },
        { status: 403 }
      );
    }
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p + "/")
  );
  if (!isProtected) return NextResponse.next();

  // Проверяем cookie better-auth. Минимальная проверка на наличие сессии — серверная страница потом
  // дополнительно валидирует её через getServerSession().
  const sessionCookie = req.cookies.get("botforge.session_token") ?? req.cookies.get("session_token");
  if (!sessionCookie) {
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Все маршруты, кроме:
     * - api/auth (better-auth ручки)
     * - _next/* (статика)
     * - favicon, изображения
     */
    "/((?!api/auth|_next/static|_next/image|favicon|icon|opengraph|robots|sitemap).*)",
  ],
};
