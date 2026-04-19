using Application.Interfaces;
using D = Domain;
using System.Linq;

namespace Infrastructure;

public class UserRepository : IUserRepository
{
    private readonly DatabaseContext _context;

    public UserRepository(DatabaseContext context)
    {
        _context = context;
    }

    public D.User GetUserByEmail(string email)
    {
        var u = _context.Users.FirstOrDefault(x => x.Email == email) ?? throw new KeyNotFoundException("There was no user with email " + email);
        return new D.User { Id = u.Id, Email = u.Email, Hash = u.Hash, Salt = u.Salt, Role = u.Role };
    }

    public D.User CreateNewUser(D.User user)
    {
        var entity = new Infrastructure.User { Email = user.Email, Hash = user.Hash, Salt = user.Salt, Role = user.Role };
        _context.Users.Add(entity);
        _context.SaveChanges();
        user.Id = entity.Id;
        return user;
    }

}
