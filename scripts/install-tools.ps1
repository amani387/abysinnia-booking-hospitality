# Run from repository root (PowerShell)
# Restores local tools defined in .config/dotnet-tools.json
Write-Host "Restoring dotnet local tools..."
dotnet tool restore

Write-Host "Verifying dotnet-ef availability..."
# dotnet tool run will execute the local tool
dotnet tool run dotnet-ef --version

Write-Host "If the previous command printed a version, dotnet-ef is installed locally. You can now run scaffolding commands."
Write-Host "Scaffold example (run from repo root):"
Write-Host "dotnet tool run dotnet-ef dbcontext scaffold \"Server=THANOS-PC\\SQLEXPRESS;Database=hospitality;Trusted_Connection=True;\" Microsoft.EntityFrameworkCore.SqlServer --project Infrastructure --startup-project API --output-dir Models --context DatabaseContext --context-dir . --use-database-names --force"
