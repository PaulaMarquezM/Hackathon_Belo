export default async function AprobarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;

  return (
    <main className="p-8">
      Aprobación temporal — placeholder de Slice 4. Token de demo: <code>{token}</code>
    </main>
  );
}

