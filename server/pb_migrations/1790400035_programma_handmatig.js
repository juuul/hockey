// Handmatig toegevoegde datums herkenbaar maken, zodat opschoon- en bronacties ze nooit weghalen of overschrijven.
// Bestaande datums zonder bron-id en zonder kalenderplanning zijn per definitie met de hand ingevoerd.
migrate(app => {
  const c = app.findCollectionByNameOrId("programma")
  c.fields.add(new BoolField({ name: "handmatig" }))
  app.save(c)
  app.db().newQuery("UPDATE programma SET handmatig = TRUE WHERE bronId = '' AND (bronPlanning IS NULL OR bronPlanning IN ('', 'null'))").execute()
}, app => { throw new Error("Handmatige markering behouden") })
