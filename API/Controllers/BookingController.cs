using Application.DTOs;
using Application.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace API.Controllers;

[ApiController]
[Route("[controller]")]
public class BookingController : ControllerBase
{
    private readonly IBookingService _bookingService;

    public BookingController(IBookingService bookingService)
    {
        _bookingService = bookingService;
    }

    // GET /booking/available?businessId=1&from=2026-04-05&to=2026-04-06
    [HttpGet]
    [Route("available")]
    public ActionResult<List<AvailableRoomDTO>> GetAvailable([FromQuery] int businessId, [FromQuery] DateTime from, [FromQuery] DateTime to)
    {
        try
        {
            var result = _bookingService.GetAvailableRooms(businessId, from, to);
            return Ok(result);
        }
        catch (ArgumentException a)
        {
            return BadRequest(a.Message);
        }
        catch (Exception e)
        {
            return StatusCode(500, e.Message);
        }
    }

    [HttpPost]
    public ActionResult Book([FromBody] CreateBookingDTO dto)
    {
        try
        {
            var booking = _bookingService.CreateBooking(dto);
            return Created("", booking);
        }
        catch (KeyNotFoundException k)
        {
            return NotFound(k.Message);
        }
        catch (Exception e)
        {
            return BadRequest(e.Message);
        }
    }
}
