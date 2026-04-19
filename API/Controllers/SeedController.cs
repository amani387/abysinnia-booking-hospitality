using Application.DTOs;
using Application.Interfaces;
using Domain;
using Infrastructure;
using Microsoft.AspNetCore.Mvc;
using System.Linq;

namespace API.Controllers;

[ApiController]
[Route("[controller]")]
public class SeedController : ControllerBase
{
    private readonly DatabaseContext _context;
    private readonly IAuthenticationService _auth;

    public SeedController(DatabaseContext context, IAuthenticationService auth)
    {
        _context = context;
        _auth = auth;
    }

    [HttpPost]
    [Route("")]
    public ActionResult Seed()
    {
        try
        {
            // If already seeded, return
            if (_context.Businesses.Any() || _context.Users.Any())
                return BadRequest("Database already contains data.");

            // Create admin user via authentication service so hashing/salt logic is applied
            var adminDto = new LoginAndRegisterDTO { Email = "admin@local", Password = "P@ssw0rd!", Role = "Admin" };
            _auth.Register(adminDto);

            // Create sample business
            var business = new Infrastructure.Business
            {
                Name = "Demo Hotel",
                Location = "Demo City",
                Type = "Hotel",
                IsApproved = true
            };
            _context.Businesses.Add(business);
            _context.SaveChanges();

            // Add a couple of rooms
            var room1 = new Infrastructure.Room { BusinessId = business.Id, Name = "Room 101", Price = 50, IsActive = true };
            var room2 = new Infrastructure.Room { BusinessId = business.Id, Name = "Room 102", Price = 75, IsActive = true };
            _context.Rooms.AddRange(room1, room2);
            _context.SaveChanges();

            return Ok(new { Message = "Seeded admin user, demo business and rooms.", AdminEmail = adminDto.Email, AdminPassword = adminDto.Password });
        }
        catch (Exception e)
        {
            return StatusCode(500, e.Message);
        }
    }
}
