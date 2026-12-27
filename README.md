# War KRS

A course registration simulator that stays correct while 10,000 simulated students compete for the same seats.

> **Status: design finished, application not built yet.** The SQL strategy was tested in a small [prototype](prototype/README.md). Progress is in [docs/PROGRESS.md](docs/PROGRESS.md).

At Indonesian universities, "war KRS" is the rush when course registration (*Kartu Rencana Studi*) opens and everyone wants the same classes. A system that reads the free seats first and saves later can put 43 students in a class of 40.

This project sends the same rush to two engines:

- **Naive engine:** count, compare, save. It breaks.
- **Safe engine:** one PostgreSQL transaction with a student lock and a conditional seat update.

## Documents

- [Product requirements](docs/PRD.md): the problem, the business rules, and the targets
- [Technical design](docs/DESIGN.md): schema, transaction, queue, API, and failure behavior
- [Roadmap](docs/ROADMAP.md): the phases and when each one is done
- [Prototype](prototype/README.md): the first evidence, with its limits

All students, courses, and schedules are fictional. The project is not connected to any university.

## License

[MIT](LICENSE)
