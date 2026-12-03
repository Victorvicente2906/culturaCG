import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const db = new PrismaClient();

const organizer = await db.user.findUniqueOrThrow({
  where: { email: 'organizador@agendaculturalcg.com' },
});

const festivalImage = JSON.stringify([
  'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?auto=format&fit=crop&w=900&q=80',
]);
const fairImage = JSON.stringify([
  'https://images.unsplash.com/photo-1528605248644-14dd04022da1?auto=format&fit=crop&w=900&q=80',
]);

const festivalStart = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
const festivalEnd = new Date(Date.now() + 12 * 24 * 60 * 60 * 1000);
const fairStart = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
const fairEnd = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000);

await db.event.upsert({
  where: { id: 'demo-festival-approved' },
  update: { status: 'approved', rejectionReason: null },
  create: {
    id: 'demo-festival-approved',
    title: 'Festival Cultural do Cerrado',
    description:
      'Um festival que celebra a riqueza cultural, musical e gastronômica do Cerrado com artistas locais, oficinas e apresentações ao ar livre.',
    categoryId: 'festival',
    startDateTime: festivalStart,
    endDateTime: festivalEnd,
    venueName: 'Parque das Nações Indígenas',
    address: 'Av. Afonso Pena, 2200, Campo Grande - MS',
    images: festivalImage,
    isFree: true,
    ticketPrice: 0,
    status: 'approved',
    organizerId: organizer.id,
  },
});

await db.event.upsert({
  where: { id: 'cmx3xksgq0003fy6wvsm82002' },
  update: { status: 'pending', rejectionReason: null },
  create: {
    id: 'cmx3xksgq0003fy6wvsm82002',
    title: 'Feira Cultural da Cidade',
    description:
      'Exposição de artesanato, música ao vivo, literatura e experiências de empreendedorismo cultural com produtores locais.',
    categoryId: 'fair',
    startDateTime: fairStart,
    endDateTime: fairEnd,
    venueName: 'Feira Central',
    address: 'Rua Manoel Faria, 100, Campo Grande - MS',
    images: fairImage,
    isFree: true,
    ticketPrice: 0,
    status: 'pending',
    organizerId: organizer.id,
  },
});

const summary = await db.event.findMany({
  orderBy: { title: 'asc' },
  select: { title: true, status: true },
});

console.log('Estado da demo preparado:');
for (const event of summary) {
  console.log(`- ${event.title}: ${event.status}`);
}

await db.$disconnect();
