
// ========================================
// ELEMENTS
// ========================================

const datatypeSelect = document.getElementById('datatype');

const tagForm = document.getElementById('tagForm');

const message = document.getElementById('message');

const tagsTableBody = document.getElementById('tagsTableBody');

const submitButton = document.getElementById('submitButton');

const cancelButton = document.getElementById('cancelButton');

const formTitle = document.getElementById('formTitle');


// Bulk selection elements

const selectAllTags = document.getElementById('selectAllTags');

const selectedCount = document.getElementById('selectedCount');

const deleteSelectedButton = document.getElementById('deleteSelectedButton');

let selectedTagIds = new Set();


// Import elements

const importButton = document.getElementById('importButton');

const excelFile = document.getElementById('excelFile');

const importModal = document.getElementById('importModal');

const modalTitle = document.getElementById('modalTitle');

const modalMessage = document.getElementById('modalMessage');

const modalIcon = document.getElementById('modalIcon');

const importResults = document.getElementById('importResults');

const modalActions = document.getElementById('modalActions');

const insertedCount = document.getElementById('insertedCount');

const updatedCount = document.getElementById('updatedCount');

const errorCount = document.getElementById('errorCount');

const errorDetails = document.getElementById('errorDetails');

const errorList = document.getElementById('errorList');

const closeModalButton = document.getElementById('closeModalButton');

let editingId = null;


// ========================================
// LUCIDE ICONS
// ========================================

function refreshIcons() {

    if (window.lucide) {
        window.lucide.createIcons();
    }

}


// ========================================
// TABS
// ========================================

document.querySelectorAll('.tab-button').forEach(button => {

    button.addEventListener('click', () => {

        const tabName = button.dataset.tab;

        document.querySelectorAll('.tab-button').forEach(item => {
            item.classList.remove('active');
        });

        document.querySelectorAll('.tab-content').forEach(item => {
            item.classList.remove('active');
        });

        button.classList.add('active');

        document.getElementById(tabName).classList.add('active');

        if (tabName === 'registered') {
            loadTags();
        }

    });

});


// ========================================
// LOAD DATATYPES
// ========================================

async function loadDatatypes() {

    try {

        const response = await fetch('/datatypes');

        if (!response.ok) {
            throw new Error('Error loading Datatypes');
        }

        const result = await response.json();

        datatypeSelect.replaceChildren();

        datatypeSelect.add(
            new Option('Select a Datatype', '')
        );

        result.data.forEach(item => {

            datatypeSelect.add(
                new Option(item.datatype, item.id)
            );

        });

    } catch (error) {

        console.error(error);

        datatypeSelect.replaceChildren(
            new Option('Error loading Datatypes', '')
        );

    }

}


// ========================================
// UPDATE SELECTION DISPLAY
// ========================================

function updateSelectionDisplay() {

    const count = selectedTagIds.size;

    selectedCount.textContent =
        `${count} ${count === 1 ? 'Tag' : 'Tags'} selected`;

    deleteSelectedButton.disabled = count === 0;

    const checkboxes = tagsTableBody.querySelectorAll('.tag-checkbox');

    const total = checkboxes.length;

    const checked = [...checkboxes].filter(
        checkbox => checkbox.checked
    ).length;

    selectAllTags.checked = total > 0 && checked === total;

    selectAllTags.indeterminate =
        checked > 0 && checked < total;

}


// ========================================
// LOAD TAGS
// ========================================

async function loadTags() {

    try {

        const response = await fetch('/tags');

        if (!response.ok) {
            throw new Error('Error loading Tags');
        }

        const result = await response.json();

        // Reset selection whenever table reloads

        selectedTagIds.clear();

        selectAllTags.checked = false;

        selectAllTags.indeterminate = false;

        tagsTableBody.replaceChildren();


        if (!result.data || result.data.length === 0) {

            const row = tagsTableBody.insertRow();

            const cell = row.insertCell();

            cell.colSpan = 5;

            cell.textContent = 'No Tags registered';

            updateSelectionDisplay();

            return;

        }


        // Create each Tag row

        result.data.forEach(tag => {

            const row = tagsTableBody.insertRow();


            // 1. CHECKBOX

            const checkboxCell = row.insertCell();

            const checkbox = document.createElement('input');

            checkbox.type = 'checkbox';

            checkbox.className = 'tag-checkbox';

            checkbox.value = tag.id;

            checkbox.addEventListener('change', () => {

                if (checkbox.checked) {

                    selectedTagIds.add(Number(tag.id));

                } else {

                    selectedTagIds.delete(Number(tag.id));

                }

                updateSelectionDisplay();

            });

            checkboxCell.appendChild(checkbox);


            // 2. NAME

            const nameCell = row.insertCell();

            nameCell.textContent = tag.name;


            // 3. DATATYPE

            const datatypeCell = row.insertCell();

            datatypeCell.textContent = tag.datatype;


            // 4. DESCRIPTION

            const descriptionCell = row.insertCell();

            descriptionCell.textContent = tag.description || '-';


            // 5. ACTIONS

            const actionsCell = row.insertCell();

            actionsCell.className = 'actions';


            // EDIT BUTTON

            const editButton = document.createElement('button');

            editButton.type = 'button';

            editButton.className = 'icon-button edit-button';

            editButton.title = 'Edit Tag';

            editButton.innerHTML =
                '<i data-lucide="pencil"></i>';

            editButton.addEventListener('click', () => {

                editTag(tag);

            });


            // DELETE BUTTON

            const deleteButton = document.createElement('button');

            deleteButton.type = 'button';

            deleteButton.className = 'icon-button delete-button';

            deleteButton.title = 'Delete Tag';

            deleteButton.innerHTML =
                '<i data-lucide="trash-2"></i>';

            deleteButton.addEventListener('click', () => {

                deleteTag(tag.id, tag.name);

            });


            // Add both buttons to Actions cell

            actionsCell.append(editButton, deleteButton);

        });


        updateSelectionDisplay();

        refreshIcons();

    } catch (error) {

        console.error(error);

        tagsTableBody.replaceChildren();

        const row = tagsTableBody.insertRow();

        const cell = row.insertCell();

        cell.colSpan = 5;

        cell.textContent = 'Error loading Tags';

        updateSelectionDisplay();

    }

}


// ========================================
// SELECT ALL TAGS
// ========================================

selectAllTags.addEventListener('change', () => {

    const checkboxes =
        tagsTableBody.querySelectorAll('.tag-checkbox');

    checkboxes.forEach(checkbox => {

        checkbox.checked = selectAllTags.checked;

        const id = Number(checkbox.value);

        if (checkbox.checked) {

            selectedTagIds.add(id);

        } else {

            selectedTagIds.delete(id);

        }

    });

    updateSelectionDisplay();

});


// ========================================
// DELETE SELECTED TAGS
// ========================================

deleteSelectedButton.addEventListener('click', async () => {

    const ids = [...selectedTagIds];

    if (ids.length === 0) {
        return;
    }

    const confirmed = confirm(
        `Are you sure you want to delete ${ids.length} selected Tag(s)?`
    );

    if (!confirmed) {
        return;
    }

    try {

        deleteSelectedButton.disabled = true;

        const response = await fetch('/tags', {

            method: 'DELETE',

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify({ ids })

        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Error deleting Tags');
        }

        alert(result.message);

        await loadTags();

    } catch (error) {

        console.error(error);

        alert(error.message);

        updateSelectionDisplay();

    }

});


// ========================================
// REGISTER / UPDATE TAG
// ========================================

tagForm.addEventListener('submit', async event => {

    event.preventDefault();

    const tagData = {

        name: document.getElementById('name').value.trim(),

        datatype_id: Number(datatypeSelect.value),

        description: document.getElementById('description').value.trim()

    };

    const isEditing = editingId !== null;

    const url = isEditing
        ? `/tags/${editingId}`
        : '/tags';

    const method = isEditing
        ? 'PUT'
        : 'POST';

    try {

        submitButton.disabled = true;

        const response = await fetch(url, {

            method,

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify(tagData)

        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Error saving Tag');
        }

        resetForm();

        message.textContent = isEditing
            ? 'Tag successfully updated!'
            : 'Tag successfully registered!';

        message.style.color = 'green';

        await loadTags();

    } catch (error) {

        message.textContent = error.message;

        message.style.color = 'red';

        console.error(error);

    } finally {

        submitButton.disabled = false;

    }

});


// ========================================
// EDIT TAG
// ========================================

function editTag(tag) {

    editingId = tag.id;

    document.getElementById('name').value = tag.name;

    datatypeSelect.value = String(tag.datatype_id);

    document.getElementById('description').value =
        tag.description || '';

    formTitle.textContent = 'Edit Tag';

    submitButton.innerHTML =
        '<i data-lucide="save"></i> Update Tag';

    cancelButton.hidden = false;

    message.textContent = '';

    document.querySelector('[data-tab="register"]').click();

    refreshIcons();

}


// ========================================
// DELETE SINGLE TAG
// ========================================

async function deleteTag(id, name) {

    const confirmed = confirm(
        `Are you sure you want to delete the Tag "${name}"?`
    );

    if (!confirmed) {
        return;
    }

    try {

        const response = await fetch(`/tags/${id}`, {
            method: 'DELETE'
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Error deleting Tag');
        }

        await loadTags();

    } catch (error) {

        alert(error.message);

        console.error(error);

    }

}


// ========================================
// RESET FORM
// ========================================

function resetForm() {

    tagForm.reset();

    editingId = null;

    formTitle.textContent = 'Register New Tag';

    submitButton.innerHTML =
        '<i data-lucide="save"></i> Register Tag';

    cancelButton.hidden = true;

    message.textContent = '';

    refreshIcons();

}


cancelButton.addEventListener('click', resetForm);


// ========================================
// IMPORT MODAL
// ========================================

function showImportModal() {

    importModal.hidden = false;

    modalTitle.textContent = 'Importing Tags';

    modalMessage.textContent =
        'Please wait while the file is being processed.';

    modalIcon.innerHTML =
        '<i data-lucide="file-spreadsheet"></i>';

    importResults.hidden = true;

    modalActions.hidden = true;

    errorDetails.hidden = true;

    errorList.replaceChildren();

    refreshIcons();

}


function showImportResult(result) {

    modalTitle.textContent = 'Import Completed';

    modalMessage.textContent =
        'The Excel file has been processed successfully.';

    modalIcon.innerHTML =
        '<i data-lucide="check-circle"></i>';

    insertedCount.textContent = result.summary.inserted;

    updatedCount.textContent = result.summary.updated;

    errorCount.textContent = result.summary.errors;

    importResults.hidden = false;

    modalActions.hidden = false;

    errorList.replaceChildren();

    if (
        result.errorDetails &&
        result.errorDetails.length > 0
    ) {

        errorDetails.hidden = false;

        result.errorDetails.forEach(item => {

            const li = document.createElement('li');

            li.textContent =
                `Row ${item.row} - ${item.name || 'Unnamed'}: ${item.message}`;

            errorList.appendChild(li);

        });

    } else {

        errorDetails.hidden = true;

    }

    refreshIcons();

}


function showImportError(errorMessage) {

    modalTitle.textContent = 'Import Failed';

    modalMessage.textContent = errorMessage;

    modalIcon.innerHTML =
        '<i data-lucide="alert-circle"></i>';

    importResults.hidden = true;

    modalActions.hidden = false;

    refreshIcons();

}


function closeImportModal() {

    importModal.hidden = true;

}


// ========================================
// IMPORT EXCEL FILE
// ========================================

importButton.addEventListener('click', () => {

    excelFile.click();

});


excelFile.addEventListener('change', async () => {

    const file = excelFile.files[0];

    if (!file) {
        return;
    }

    showImportModal();

    try {

        const formData = new FormData();

        formData.append('file', file);

        const response = await fetch('/tags/import', {

            method: 'POST',

            body: formData

        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || 'Import failed');
        }

        await loadTags();

        showImportResult(result);

    } catch (error) {

        console.error(error);

        showImportError(error.message);

    } finally {

        excelFile.value = '';

    }

});


// ========================================
// MODAL CLOSE
// ========================================

closeModalButton.addEventListener(
    'click',
    closeImportModal
);


// ========================================
// REFRESH BUTTON
// ========================================

document.getElementById('refreshButton').addEventListener(
    'click',
    loadTags
);


// ========================================
// INITIALIZATION
// ========================================

loadDatatypes();

loadTags();

refreshIcons();
