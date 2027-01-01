import { defineMessages } from "@daive/sdk/i18n"

const items = (count: number) => (count === 1 ? "1 item" : `${count} items`)

export const StoresMessages = defineMessages("stores", {
  en: {
    stores: "Stores",
    myStores: "My stores",
    description: "Lists of my own, such as contacts or decisions, shaped by the fields I choose.",
    storesHint: "What I keep a list of. Agents, scripts and hooks work with it too.",
    unreadable: "The stores could not be read",
    itemsUnreadable: "The items could not be read",
    noStore: "No store",
    noStoreHint: "Keep a list of anything: contacts, decisions, servers. I choose its fields.",
    newStore: "New store",
    unknownStore: "There is no such store any more",
    unknownItem: "There is no such item any more",
    countItems: (p: { count: number }) => items(p.count),
    countToRepair: (p: { count: number }) => `${p.count} to repair`,
    settings: "Settings of the store",
    name: "Name",
    nameExample: "Contacts",
    one: "One of its items",
    oneHint: "How a single item is called, where an agent says what it works on.",
    oneExample: "Contact",
    icon: "Icon",
    fields: "Fields",
    fieldsHint: "What each item holds. The list is filtered by them.",
    titleField: "Title",
    titleHint: "The field an item is called by, wherever it is named.",
    needsName: "It needs a name.",
    needsField: "It needs a field.",
    needsTitle: "It needs a field for the title: a text, a link, a choice, a number or a date.",
    fieldsUnfinished: "A field is not finished.",
    willNotFit: (p: { count: number }) =>
      p.count === 1
        ? "1 item does not fit these fields. It keeps its values, and I repair it on its page."
        : `${p.count} items do not fit these fields. They keep their values, and I repair each on its page.`,
    create: "Create",
    cancel: "Cancel",
    remove: "Remove",
    removeStore: "Remove the store",
    removeTitle: (p: { name: string }) => `Remove ${p.name}?`,
    removeStoreBody: (p: { count: number }) =>
      p.count === 0
        ? "Its file is deleted from the project. It holds no item."
        : `Its file is deleted from the project, and ${items(p.count)} with it. This cannot be undone.`,
    removeItem: "Remove the item",
    removeItemBody: "This cannot be undone.",
    newItem: "New item",
    viewAll: "All",
    searchPlaceholder: "Search in the items",
    noItem: "No item yet",
    noItemHint: "I add the first one, or an agent or a script does.",
    showMore: "Show more",
    noMatch: "No item matches",
    noMatchHint: "Change the search or the filters.",
    noChoice: "None",
    toRepair: "To repair",
    fits: "Fits its fields",
    someToRepair: (p: { count: number }) =>
      p.count === 1
        ? "1 item no longer fits the fields of this store. Nothing of it is lost."
        : `${p.count} items no longer fit the fields of this store. Nothing of them is lost.`,
    showThem: "Show what to repair",
    itemToRepair:
      "This item no longer fits the fields of its store. What is wrong is said at each field.",
    missing: "It is required, and empty.",
    wrong: (p: { expected: string; held: string }) => `${p.expected}. It holds: ${p.held}`,
    notJson: "It is not finished: it is not JSON yet.",
    leftovers: "Values without a field",
    leftoversHint:
      "Their field was renamed or removed. I put them in another field, or let them go.",
    repair: "Repair",
    putIn: (p: { field: string }) => `Put in ${p.field}`,
    forget: "Remove the value",
    forgetTitle: (p: { name: string }) => `Remove the values of ${p.name}?`,
    forgetBody: (p: { count: number }) =>
      `They are removed from ${items(p.count)}. This cannot be undone.`,
    repaired: (p: { count: number }) => `${items(p.count)} repaired`,
    details: "Details",
    number: "Number",
    added: "Added",
    changed: "Changed",
    ran: "Runs and sessions",
    eventAdded: "An item is added to a store",
    eventChanged: "An item of a store is changed",
    eventRemoved: "An item is removed from a store",
    actionDescribe: "List the stores and their fields",
    actionList: "List the items of a store",
    actionRead: "Read an item of a store",
    actionAdd: "Add an item to a store",
    actionChange: "Change an item of a store",
    actionRemove: "Remove an item from a store",
    aboutAdd: (p: { title: string; store: string }) => `Add “${p.title}” to ${p.store}`,
    aboutChange: (p: { title: string; store: string; fields: string }) =>
      `Change ${p.fields} of “${p.title}” in ${p.store}`,
    aboutRemove: (p: { title: string; store: string }) => `Remove “${p.title}” from ${p.store}`,
  },
})
