# GitHub Pages deployment

Build with `npm ci` and `npm run build`. The deployable directory is `dist/`. Run `npm run preview` to check it locally.

For the GitHub Actions deployment, select **GitHub Actions** as the repository’s Pages publishing source and confirm its custom domain is `tiredperson.com`. Run **Deploy TiredPerson to GitHub Pages** from the default branch. The workflow checks the site before publishing the artifact. The working tree and pull requests can be reviewed using the separate check workflow.

After deployment, open the homepage and a direct article URL. Check the sitemap, RSS feed, old `/#/blogs/2` address, and the domain’s HTTPS setting.

[GitHub Pages publishing source documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
