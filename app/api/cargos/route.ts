import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { compararCargos } from "@/lib/cargos";

export async function GET() {
  const cargos = await prisma.cargo.findMany({ select: { id: true, cargo: true } });
  return NextResponse.json(
    cargos.sort((a, b) => compararCargos(a.cargo, b.cargo) || a.id - b.id),
    { headers: { "Cache-Control": "no-store" } }
  );
}
