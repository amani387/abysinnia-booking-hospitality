using System.Net.Mime;
using System.Reflection;
using System.Text;
using Application;
using Application.DTOs;
using Application.Helpers;
using Application.Interfaces;
using Application.Validators;
using AutoMapper;
using Domain;
using Domain.Interfaces;
using FluentValidation;
using Infrastructure;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Swashbuckle.AspNetCore.SwaggerUI;
using Microsoft.Extensions.DependencyInjection;

var builder = WebApplication.CreateBuilder(args);

Console.WriteLine("initializing");


// Add services to the container.

builder.Services.AddControllers();

builder.Services.AddEndpointsApiExplorer();

builder.Services.AddSwaggerGen();

builder.Services.AddValidatorsFromAssemblies(AppDomain.CurrentDomain.GetAssemblies());


var mapper = new MapperConfiguration(configuration =>
{
    configuration.CreateMap<PostProductDTO, Product>();
    // Booking related mappings (DTO -> Domain) if needed in the future
}).CreateMapper();
builder.Services.AddSingleton(mapper);

// Configure EF Core provider based on configuration. If no SQL Server connection is provided,
// fall back to the existing SQLite file-based DB for local/dev convenience.
var sqlServerConn = builder.Configuration.GetConnectionString("DefaultConnection");
// Log connection strings to help diagnose which connection string will be used at startup
Console.WriteLine("Configuration: DefaultConnection = '" + (sqlServerConn ?? "(null)") + "'");
// Also dump any ConnectionStrings section entries
var csSection = builder.Configuration.GetSection("ConnectionStrings");
if (csSection.Exists())
{
    foreach (var child in csSection.GetChildren())
    {
        Console.WriteLine($"ConnectionStrings:{child.Key} = '{child.Value}'");
    }
}
if (!string.IsNullOrWhiteSpace(sqlServerConn))
{
    builder.Services.AddDbContext<DatabaseContext>(options => options.UseSqlServer(sqlServerConn));
}
else
{
    builder.Services.AddDbContext<DatabaseContext>(options => options.UseSqlite("Data source=db.db"));
}

builder.Services.Configure<AppSettings>(builder.Configuration.GetSection("AppSettings"));
builder.Services.AddScoped<IProductService, ProductService>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IProductRepository, ProductRepository>();
builder.Services.AddScoped<IAuthenticationService, AuthenticationService>();
// Booking services and repositories
builder.Services.AddScoped<Application.Interfaces.IBookingRepository, BookingRepository>();
builder.Services.AddScoped<Application.Interfaces.IBookingService, BookingService>();
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateAudience = false,
        ValidateIssuer = false,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(
            builder.Configuration.GetValue<string>("AppSettings:Secret")))
    };
});
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("AdminPolicy", (policy) => { policy.RequireRole("Admin");});
});

builder.Services.AddCors();

var app = builder.Build();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();

}

// Ensure database is created at startup. This will create the SQLite file or the SQL Server database schema
// when the application starts so CRUD operations work without requiring manual migration steps.
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<DatabaseContext>();
    db.Database.EnsureCreated();
}

app.UseCors(options =>
{
    options.SetIsOriginAllowed(origin => true)
        .AllowAnyMethod()
        .AllowAnyHeader()
        .AllowCredentials();
});

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
