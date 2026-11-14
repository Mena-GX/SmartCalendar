
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useAuth } from './AuthContext';

export default function ChangePasswordScreen({ navigation }) {

  const { changePassword } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isLoading, setIsLoading] = useState(false);

  const handleChangePassword = async () => {

    // Check for empty fields
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert(
        'Missing Information',
        'Please fill out all password fields.'
      );
      return;
    }

    // Check new password length
    if (newPassword.length < 8) {
      Alert.alert(
        'Password Too Short',
        'Your new password must be at least 8 characters long.'
      );
      return;
    }

    // Check that passwords match
    if (newPassword !== confirmPassword) {
      Alert.alert(
        'Passwords Do Not Match',
        'Please make sure your new passwords match.'
      );
      return;
    }

    // Check that the new password is different
    if (currentPassword === newPassword) {
      Alert.alert(
        'Invalid Password',
        'Your new password must be different from your current password.'
      );
      return;
    }

    try {
      setIsLoading(true);

      if (!changePassword) {
        throw new Error(
          'Password updating is not configured in AuthContext yet.'
        );
      }

      await changePassword(currentPassword, newPassword);

      Alert.alert(
        'Password Updated',
        'Your password has been successfully changed.',
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

    } catch (error) {
      Alert.alert(
        'Unable to Change Password',
        error.message || 'Something went wrong. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Reusable password input
  const PasswordInput = ({
    label,
    value,
    onChangeText,
    visible,
    setVisible,
    placeholder,
  }) => {
    return (
      <View style={styles.inputGroup}>

        <Text style={styles.inputLabel}>{label}</Text>

        <View style={styles.passwordContainer}>

          <TextInput
            style={styles.input}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor="#A5A9B5"
            secureTextEntry={!visible}
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
          />

          <Pressable
            onPress={() => setVisible(!visible)}
            style={styles.eyeButton}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          >
            <Ionicons
              name={visible ? 'eye-off-outline' : 'eye-outline'}
              size={22}
              color="#858B9C"
            />
          </Pressable>

        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >

        {/* Header */}
        <View style={styles.header}>

          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backButton}
          >
            <Ionicons
              name="arrow-back"
              size={25}
              color="#2978d0"
            />
          </Pressable>

          <Text style={styles.headerTitle}>
            Change Password
          </Text>

        </View>

        <Text style={styles.subtitle}>
          Update your password to keep your SmartCalendar
          account secure.
        </Text>

        {/* Password Form */}
        <View style={styles.form}>

          <PasswordInput
            label="Current Password"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            visible={showCurrent}
            setVisible={setShowCurrent}
            placeholder="Enter current password"
          />

          <PasswordInput
            label="New Password"
            value={newPassword}
            onChangeText={setNewPassword}
            visible={showNew}
            setVisible={setShowNew}
            placeholder="Enter new password"
          />

          <Text style={styles.passwordHint}>
            Password must be at least 8 characters long.
          </Text>

          <PasswordInput
            label="Confirm New Password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            visible={showConfirm}
            setVisible={setShowConfirm}
            placeholder="Re-enter new password"
          />

        </View>

        {/* Change Password Button */}
        <Pressable
          style={({ pressed }) => [
            styles.saveButton,
            pressed && !isLoading && styles.buttonPressed,
            isLoading && styles.disabledButton,
          ]}
          onPress={handleChangePassword}
          disabled={isLoading}
          accessibilityRole="button"
        >

          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>
              Update Password
            </Text>
          )}

        </Pressable>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: '#fff',
  },

  content: {
    padding: 20,
    paddingTop: 25,
    flexGrow: 1,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },

  backButton: {
    marginRight: 12,
    padding: 4,
  },

  headerTitle: {
    fontSize: 27,
    fontWeight: 'bold',
    color: '#252B42',
  },

  subtitle: {
    fontSize: 14,
    color: '#777E90',
    lineHeight: 21,
    marginLeft: 45,
    marginBottom: 35,
  },

  form: {
    marginTop: 10,
  },

  inputGroup: {
    marginBottom: 22,
  },

  inputLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#30364D',
    marginBottom: 9,
  },

  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DDE1E9',
    borderRadius: 10,
    backgroundColor: '#FAFBFD',
    paddingHorizontal: 12,
  },

  input: {
    flex: 1,
    height: 52,
    fontSize: 15,
    color: '#30364D',
  },

  eyeButton: {
    padding: 8,
  },

  passwordHint: {
    fontSize: 12,
    color: '#858B9C',
    marginTop: -12,
    marginBottom: 22,
  },

  saveButton: {
    backgroundColor: '#2978d0',
    borderRadius: 10,
    height: 53,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 15,
  },

  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },

  buttonPressed: {
    opacity: 0.8,
  },

  disabledButton: {
    opacity: 0.6,
  },

});