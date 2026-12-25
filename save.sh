cd /workspaces/Autonomy-
rm -rf autonomy-command/.git
echo "node_modules/" >> .gitignore
git add .
git commit -m "Add autonomy-command project"
git push
