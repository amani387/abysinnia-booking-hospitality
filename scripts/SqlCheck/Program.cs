using System;
using Microsoft.Data.SqlClient;

class Program
{
    static int Main(string[] args)
    {
        var connStr = args.Length > 0 ? args[0] : "Server=THANOS-PC\\SQLEXPRESS;Database=hospitality;Trusted_Connection=True;Connect Timeout=5;";
        Console.WriteLine("Using connection string: " + connStr);
        try
        {
            using var conn = new SqlConnection(connStr);
            conn.Open();
            Console.WriteLine("Connection opened successfully.");
            using var cmd = conn.CreateCommand();
            cmd.CommandText = "SELECT name FROM sys.databases;";
            using var reader = cmd.ExecuteReader();
            Console.WriteLine("Databases on server:");
            while (reader.Read())
            {
                Console.WriteLine(" - " + reader.GetString(0));
            }
            return 0;
        }
        catch (Exception e)
        {
            Console.WriteLine("Exception:\n" + e);
            return 2;
        }
    }
}
