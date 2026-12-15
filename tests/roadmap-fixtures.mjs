const categories = ['offensive-security', 'research', 'competitions', 'ai-security'];

export function fixture(count) {
  const milestones = [], relationships = [], overrides = {};
  for (let i = 0; i < count; i++) {
    const id = 'example-' + String(i).padStart(3, '0');
    const year = 2023 + Math.floor(i / 16);
    const quarter = year + '-Q' + (Math.floor(i / 3) % 4 + 1);
    const status = ['completed', 'in-progress', 'planned', 'inactive'][i % 4];
    let timeline = i % 9 === 0 ? null : { quarter };
    if (i % 13 === 0) timeline = { year, approximate: true };
    if (i % 7 === 0 && i % 9 !== 0) timeline = { start: quarter, end: status === 'in-progress' ? 'ongoing' : (year + 1) + '-Q1' };
    milestones.push({
      id, title: i % 3 === 0 ? 'Extended project with a long multiline technical label ' + i : 'Portfolio milestone ' + i,
      type: i % 5 ? 'project' : 'training', status,
      categories: [categories[i % 4], ...(i % 3 === 0 ? [categories[(i + 1) % 4]] : [])],
      timeline, skills: [], links: [], evidence: [], html: '<p>Synthetic performance fixture.</p>', draft: false,
    });
    if (i < 8) overrides[id] = { x: (i % 4) * 174, y: Math.floor(i / 4) * 142 };
    if (i > 0 && i % 11 !== 0) relationships.push({
      source: milestones[Math.floor((i - 1) / 2)].id, target: id, type: 'progression',
    });
    if (i > 4 && i % 4 === 0) relationships.push({ source: milestones[i - 3].id, target: id, type: 'prerequisite' });
    if (i > 7 && i % 17 === 0) relationships.push({ source: id, target: milestones[i - 7].id, type: 'related' });
  }
  return { milestones, relationships, overrides };
}
