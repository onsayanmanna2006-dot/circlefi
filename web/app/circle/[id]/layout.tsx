export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  return { title: `Circle #${(await params).id}` };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
