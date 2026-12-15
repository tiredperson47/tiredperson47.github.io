export function searchableText(article) {
  return [article.title, article.description, article.category, article.slug, ...article.tags]
    .join(' ').toLowerCase().replaceAll('-', ' ');
}

export function articleMatches(article, query) {
  const terms = query.toLowerCase().replaceAll('-', ' ').trim().split(/\s+/u).filter(Boolean);
  const text = searchableText(article);
  return terms.every((term) => text.includes(term));
}
