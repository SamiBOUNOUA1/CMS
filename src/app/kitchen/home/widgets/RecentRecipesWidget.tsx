'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/LanguageContext';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface RecipeRow {
  _id: string;
  name: string;
  servings?: number;
  category?: string;
}

export default function RecentRecipesWidget() {
  const t = useT();
  const tk = t.kitchenHome;
  const [recipes, setRecipes] = useState<RecipeRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/kitchen/recipes?page=1&limit=5')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setRecipes(d.recipes ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={tk.recipes} viewAllHref="/kitchen/recipes" viewAllLabel={tk.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && recipes.length === 0 && <EmptyWidget message={tk.noRecipes} />}
      {!loading && recipes.map(r => (
        <Link
          key={r._id}
          href={`/kitchen/recipes/${r._id}`}
          className="block bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="text-[14px] font-medium text-g-text truncate">{r.name}</div>
          {(r.category || r.servings) && (
            <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
              {[r.category, r.servings ? tk.servings(r.servings) : null].filter(Boolean).join(' · ')}
            </div>
          )}
        </Link>
      ))}
    </WidgetCard>
  );
}
