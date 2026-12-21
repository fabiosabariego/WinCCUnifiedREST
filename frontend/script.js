
const datatypeSelect = document.getElementById('datatype');
const tagForm = document.getElementById('tagForm');
const message = document.getElementById('message');

const tagsTableBody = document.getElementById('tagsTableBody');

const submitButton = document.getElementById('submitButton');
const cancelButton = document.getElementById('cancelButton');
const formTitle = document.getElementById('formTitle');

let editingId = null;


// ==============================
// TAB NAVIGATION
// ==============================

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


// ==============================
// LOAD DATATYPES
// ==============================

async function loadDatatypes() {

    try {

        const response = await fetch('/datatypes');

        if (!response.ok) {
            throw new Error('Error loading Datatypes');
        }

        const result = await response.json();

        datatypeSelect.replaceChildren();

        const defaultOption = new Option(
            'Select a Datatype',
            ''
        );

        datatypeSelect.add(defaultOption);

        result.data.forEach(item => {

            const option = new Option(
                item.datatype,
                item.id
            );

            datatypeSelect.add(option);

        });

    } catch (error) {

        console.error(error);

        datatypeSelect.replaceChildren(
            new Option('Error loading Datatypes', '')
        );

    }

}


// ==============================
// LOAD TAGS
// ==============================

async function loadTags() {

    try {

        const response = await fetch('/tags');

        if (!response.ok) {
            throw new Error('Error loading Tags');
        }

        const result = await response.json();

        tagsTableBody.replaceChildren();

        if (result.data.length === 0) {

            const row = tagsTableBody.insertRow();
            const cell = row.insertCell();

            cell.colSpan = 5;
            cell.textContent = 'No Tags registered';

            return;
        }

        result.data.forEach(tag => {

            const row = tagsTableBody.insertRow();

            const idCell = row.insertCell();
            const nameCell = row.insertCell();
            const datatypeCell = row.insertCell();
            const descriptionCell = row.insertCell();
            const actionsCell = row.insertCell();

            idCell.textContent = tag.id;
            nameCell.textContent = tag.name;
            datatypeCell.textContent = tag.datatype;
            descriptionCell.textContent = tag.description || '-';

            actionsCell.className = 'actions';

            // Edit button
            const editButton = document.createElement('button');

            editButton.className = 'icon-button edit-button';
            editButton.title = 'Edit Tag';
            editButton.innerHTML = '<i data-lucide="pencil"></i>';
            editButton.addEventListener('click', () => editTag(tag));

            // Delete Button
            const deleteButton = document.createElement('button');
            deleteButton.className = 'icon-button delete-button';
            deleteButton.title = 'Delete Tag';
            deleteButton.innerHTML = '<i data-lucide="trash-2"></i>';
            deleteButton.addEventListener('click', () => deleteTag(tag.id, tag.name));

            actionsCell.append(editButton, deleteButton);

            lucide.createIcons();

        });

    } catch (error) {

        console.error(error);

        tagsTableBody.replaceChildren();

        const row = tagsTableBody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = 5;
        cell.textContent = 'Error loading Tags';

    }

}


// ==============================
// REGISTER / UPDATE TAG
// ==============================

tagForm.addEventListener('submit', async (event) => {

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

    const method = isEditing ? 'PUT' : 'POST';

    try {

        submitButton.disabled = true;

        const response = await fetch(url, {

            method: method,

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


// ==============================
// EDIT TAG
// ==============================

function editTag(tag) {

    editingId = tag.id;

    document.getElementById('name').value = tag.name;

    datatypeSelect.value = String(tag.datatype_id);

    document.getElementById('description').value =
        tag.description || '';

    formTitle.textContent = 'Edit Tag';

    submitButton.textContent = 'Update Tag';

    cancelButton.hidden = false;

    message.textContent = '';

    // Return to Register tab
    document.querySelector('[data-tab="register"]').click();

}


// ==============================
// DELETE TAG
// ==============================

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


// ==============================
// RESET FORM
// ==============================

function resetForm() {

    tagForm.reset();

    editingId = null;

    formTitle.textContent = 'Register New Tag';

    submitButton.textContent = 'Register Tag';

    cancelButton.hidden = true;

    message.textContent = '';

}


// Cancel editing
cancelButton.addEventListener('click', resetForm);


// Refresh table
document.getElementById('refreshButton').addEventListener(
    'click',
    loadTags
);


// Initial loading
loadDatatypes();
